import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { MediaCardProps } from "@/components/media/MediaCard";
import { detectDefaultRegion, sameMedia } from "@/lib/utils";

export interface WatchHistoryItem extends MediaCardProps {
  watchedAt: number;
  userRating?: number;
}

interface AppState {
  // Current Session Inputs
  availableTime: number; // in minutes
  setAvailableTime: (time: number) => void;
  selectedMoods: string[];
  toggleMood: (mood: string) => void;

  // Persistent User Data (synced from MongoDB)
  userDataLoaded: boolean;
  setUserDataLoaded: (loaded: boolean) => void;

  watchHistory: WatchHistoryItem[];
  setWatchHistory: (history: WatchHistoryItem[]) => void;
  rateMediaStore: (item: WatchHistoryItem) => void;
  removeFromHistory: (id: number, type?: string) => void;

  watchlist: MediaCardProps[];
  setWatchlist: (watchlist: MediaCardProps[]) => void;
  addToWatchlistStore: (item: MediaCardProps) => void;
  removeFromWatchlistStore: (id: number, type?: string) => void;

  // Preferences
  includeAdult: boolean;
  setIncludeAdult: (includeAdult: boolean) => void;
  watchRegion: string;
  setWatchRegion: (region: string) => void;

  // Transition State
  selectedMedia: MediaCardProps | null;
  setSelectedMedia: (media: MediaCardProps | null) => void;
  cachedRecommendations: MediaCardProps[];
  setCachedRecommendations: (recommendations: MediaCardProps[]) => void;

  // Advanced Filters
  mediaType: "all" | "movie" | "tv" | "anime";
  setMediaType: (type: "all" | "movie" | "tv" | "anime") => void;
  resetSession: () => void;

  // Theming
  activePalette: string;
  setActivePalette: (palette: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      availableTime: 120,
      setAvailableTime: (time) => set({ availableTime: time, cachedRecommendations: [] }),

      selectedMoods: [],
      toggleMood: (mood) =>
        set((state) => ({
          cachedRecommendations: [],
          selectedMoods: state.selectedMoods.includes(mood)
            ? state.selectedMoods.filter((m) => m !== mood)
            : [...state.selectedMoods, mood],
        })),

      userDataLoaded: false,
      setUserDataLoaded: (loaded) => set({ userDataLoaded: loaded }),
      watchHistory: [],
      setWatchHistory: (history) => set({ watchHistory: history }),
      rateMediaStore: (item) =>
        set((state) => {
          const existingIndex = state.watchHistory.findIndex((h) => sameMedia(h, item));
          if (existingIndex !== -1) {
            const newHistory = [...state.watchHistory];
            newHistory[existingIndex] = {
              ...newHistory[existingIndex],
              ...item,
              userRating: item.userRating,
              watchedAt: item.watchedAt,
            };
            return { watchHistory: newHistory };
          }
          return { watchHistory: [item, ...state.watchHistory] };
        }),
      removeFromHistory: (id, type) =>
        set((state) => ({
          watchHistory: state.watchHistory.filter((item) => !sameMedia(item, { id, type })),
        })),

      watchlist: [],
      setWatchlist: (watchlist) => set({ watchlist }),
      addToWatchlistStore: (item) =>
        set((state) => {
          if (state.watchlist.some((w) => sameMedia(w, item))) return state;
          return { watchlist: [item, ...state.watchlist] };
        }),
      removeFromWatchlistStore: (id, type) =>
        set((state) => ({
          watchlist: state.watchlist.filter((item) => !sameMedia(item, { id, type })),
        })),

      includeAdult: false,
      setIncludeAdult: (includeAdult) => set({ includeAdult, cachedRecommendations: [] }),
      watchRegion: detectDefaultRegion("IN"),
      setWatchRegion: (region) => set({ watchRegion: region.toUpperCase() }),

      selectedMedia: null,
      setSelectedMedia: (media) => set({ selectedMedia: media }),
      cachedRecommendations: [],
      setCachedRecommendations: (recommendations) => set({ cachedRecommendations: recommendations }),

      mediaType: "all",
      setMediaType: (type) => set({ mediaType: type, cachedRecommendations: [] }),
      resetSession: () =>
        set({
          availableTime: 120,
          selectedMoods: [],
          cachedRecommendations: [],
          selectedMedia: null,
          mediaType: "all",
        }),

      activePalette: "default",
      setActivePalette: (palette) => set({ activePalette: palette }),
    }),
    {
      name: "media-recommender-storage",
      partialize: (state) => ({
        availableTime: state.availableTime,
        selectedMoods: state.selectedMoods,
        activePalette: state.activePalette,
        watchRegion: state.watchRegion,
      }),
    }
  )
);
