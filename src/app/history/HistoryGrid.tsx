"use client";

import { useOptimistic, useTransition } from "react";
import { useTransitionRouter as useRouter } from "next-view-transitions";
import { motion } from "framer-motion";
import { ArrowLeft, Trash2, Heart, ThumbsUp, ThumbsDown, Eye, Clock } from "lucide-react";
import { MediaCard } from "@/components/media/MediaCard";
import { removeWatchedMedia, rateMedia } from "@/app/actions/user";
import { useAppStore, type WatchHistoryItem } from "@/lib/store/useAppStore";
import { mediaKey, sameMedia, type MediaRating } from "@/lib/utils";

type HistoryAction =
  | { type: "remove"; id: number; mediaType?: string }
  | { type: "rate"; id: number; mediaType?: string; rating: MediaRating; watchedAt: number };

function getRatingBadge(rating?: number) {
  if (rating === 2) return { icon: Heart, label: "Loved", cls: "bg-pink-500/90 text-white" };
  if (rating === 1) return { icon: ThumbsUp, label: "Liked", cls: "bg-[var(--color-m3-primary)] text-[var(--color-m3-on-primary)]" };
  if (rating === 0) return { icon: Eye, label: "Seen", cls: "bg-blue-500/90 text-white" };
  if (rating === -0.5) return { icon: Clock, label: "Snoozed", cls: "bg-zinc-600 text-white" };
  if (rating === -1) return { icon: ThumbsDown, label: "Disliked", cls: "bg-[var(--color-m3-error)] text-[var(--color-m3-on-error)]" };
  return null;
}

export function HistoryGrid({ initialHistory }: { initialHistory: WatchHistoryItem[] }) {
  const router = useRouter();
  const { setSelectedMedia, removeFromHistory, rateMediaStore } = useAppStore();
  const [, startTransition] = useTransition();

  const [optimisticHistory, setOptimisticHistory] = useOptimistic(
    initialHistory,
    (state, action: HistoryAction) => {
      if (action.type === "remove") {
        return state.filter((item) => !sameMedia(item, { id: action.id, type: action.mediaType }));
      }
      return state.map((item) =>
        sameMedia(item, { id: action.id, type: action.mediaType })
          ? { ...item, userRating: action.rating, watchedAt: action.watchedAt }
          : item
      );
    }
  );

  const handleToggleRating = async (
    e: React.MouseEvent,
    item: WatchHistoryItem,
    nextRating: MediaRating
  ) => {
    e.preventDefault();
    e.stopPropagation();

    // eslint-disable-next-line react-hooks/purity
    const now = Date.now();
    startTransition(() =>
      setOptimisticHistory({ type: "rate", id: item.id, mediaType: item.type, rating: nextRating, watchedAt: now })
    );
    const updated = { ...item, watchedAt: now, userRating: nextRating };
    rateMediaStore(updated);
    const ok = await rateMedia(item, nextRating);
    if (!ok) {
      rateMediaStore(item);
    }
  };

  const handleDelete = async (e: React.MouseEvent, item: WatchHistoryItem) => {
    e.preventDefault();
    e.stopPropagation();

    startTransition(() => {
      setOptimisticHistory({ type: "remove", id: item.id, mediaType: item.type });
    });
    removeFromHistory(item.id, item.type);
    const ok = await removeWatchedMedia(item.id, item.type);
    if (!ok) {
      rateMediaStore(item);
    }
  };

  return (
    <main className="flex-1 flex flex-col p-6 sm:p-12 max-w-7xl mx-auto w-full">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push("/discover")}
            aria-label="Back to discover"
            className="p-2 rounded-full hover:bg-[var(--color-m3-surface-variant)] transition-colors"
          >
            <ArrowLeft className="w-6 h-6 text-[var(--color-m3-on-surface)]" />
          </button>
          <div>
            <h1 className="text-3xl font-heading font-bold text-[var(--color-m3-primary)]">
              Watch History
            </h1>
            <p className="text-[var(--color-m3-outline)] text-sm">
              Your previous ratings, seen titles, and snoozed picks
            </p>
          </div>
        </div>
      </div>

      {optimisticHistory.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-[var(--color-m3-outline)] space-y-4">
          <p className="text-lg">Your history is empty.</p>
          <button
            onClick={() => router.push("/discover")}
            className="text-[var(--color-m3-primary)] font-bold hover:underline"
          >
            Go discover something new!
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-6">
          {optimisticHistory.map((item, index) => {
            const badge = getRatingBadge(item.userRating);
            const BadgeIcon = badge?.icon;
            const flippedRating: MediaRating = item.userRating === -1 ? 1 : -1;

            return (
              <motion.div
                key={mediaKey(item)}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: Math.min(index * 0.03, 0.3) }}
                className="relative group"
              >
                <MediaCard
                  {...item}
                  shape="default"
                  href={`/media/${item.type}/${item.id}`}
                  onClick={() => setSelectedMedia(item)}
                  actionButtons={
                    <div className="flex w-full items-center justify-center gap-2">
                      {badge && BadgeIcon && (
                        <button
                          onClick={(e) => handleToggleRating(e, item, flippedRating)}
                          className={`flex items-center justify-center gap-1.5 px-3 py-2 ${badge.cls} rounded-full hover:brightness-110 hover:scale-105 transition-all shadow-[var(--shadow-m3-elevation-2)]`}
                          title={`${badge.label} — click to mark as ${flippedRating === 1 ? "Liked" : "Disliked"}`}
                          aria-label={`${badge.label}. Click to mark ${item.title} as ${flippedRating === 1 ? "Liked" : "Disliked"}`}
                        >
                          <BadgeIcon className="w-3.5 h-3.5 fill-current" />
                          <span
                            className="text-[11px] font-semibold tracking-wider leading-none"
                            suppressHydrationWarning
                          >
                            {new Date(item.watchedAt).toLocaleDateString("en-GB", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "2-digit",
                            })}
                          </span>
                        </button>
                      )}
                      <button
                        onClick={(e) => handleDelete(e, item)}
                        aria-label={`Remove ${item.title} from history`}
                        className="flex items-center justify-center p-2.5 bg-[var(--color-m3-error)] text-[var(--color-m3-on-error)] rounded-full hover:brightness-110 hover:scale-110 transition-all shadow-[var(--shadow-m3-elevation-2)]"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  }
                />
              </motion.div>
            );
          })}
        </div>
      )}
    </main>
  );
}
