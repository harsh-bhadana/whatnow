"use client";

import React from "react";
import { ExternalLink } from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { tmdbImageUrl } from "@/lib/utils";

export interface Provider {
  provider_id: number;
  provider_name: string;
  logo_path: string;
  display_priority: number;
}

export interface CountryProviders {
  link: string;
  flatrate?: Provider[];
  rent?: Provider[];
  buy?: Provider[];
}

export interface WatchProvidersProps {
  providers?: {
    results?: Record<string, CountryProviders>;
  };
}

const PRIORITY_REGIONS = [
  { code: "IN", name: "India" },
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "CA", name: "Canada" },
  { code: "AU", name: "Australia" },
  { code: "FR", name: "France" },
  { code: "DE", name: "Germany" },
  { code: "JP", name: "Japan" },
  { code: "BR", name: "Brazil" },
  { code: "MX", name: "Mexico" },
];

export function WatchProviders({ providers }: WatchProvidersProps) {
  const { watchRegion, setWatchRegion } = useAppStore();

  const results = providers?.results;
  if (!results || Object.keys(results).length === 0) {
    return null;
  }

  const priorityMap = new Map(PRIORITY_REGIONS.map((r) => [r.code, r.name]));
  const availablePriority = PRIORITY_REGIONS.filter((r) => Boolean(results[r.code]));
  const extraRegions = Object.keys(results)
    .filter((code) => !priorityMap.has(code))
    .sort()
    .map((code) => ({ code, name: code }));
  const availableRegions = [...availablePriority, ...extraRegions];

  const activeRegionCode = results[watchRegion]
    ? watchRegion
    : availableRegions[0]?.code ?? null;

  const currentRegionData = activeRegionCode ? results[activeRegionCode] : null;
  if (!currentRegionData) {
    return null;
  }

  const renderProviderGroup = (title: string, items?: Provider[]) => {
    if (!items || items.length === 0) return null;

    const uniqueItems = Array.from(
      new Map(items.map((item) => [item.provider_id, item])).values()
    );

    return (
      <div className="mb-4">
        <h4 className="text-xs font-semibold text-[var(--color-m3-on-surface-variant)] uppercase tracking-wider mb-2">
          {title}
        </h4>
        <div className="flex flex-wrap gap-3">
          {uniqueItems.map((provider) => (
            <div
              key={provider.provider_id}
              className="flex items-center gap-2 pr-3 pl-1.5 py-1.5 rounded-xl bg-[var(--color-m3-surface)]/70 border border-white/5"
              title={provider.provider_name}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={tmdbImageUrl(provider.logo_path, "w45")}
                alt={provider.provider_name}
                width={32}
                height={32}
                className="w-8 h-8 rounded-lg shadow-sm"
                loading="lazy"
              />
              <span className="text-xs font-medium text-[var(--color-m3-on-surface)]">
                {provider.provider_name}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="mt-8 bg-[var(--color-m3-surface-variant)]/30 border border-white/5 rounded-2xl p-4 sm:p-6 backdrop-blur-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
        <h3 className="text-lg font-heading font-bold text-[var(--color-m3-primary)]">
          Where to Watch
        </h3>

        {availableRegions.length > 1 && (
          <select
            aria-label="Select streaming region"
            value={activeRegionCode || "IN"}
            onChange={(e) => setWatchRegion(e.target.value)}
            className="bg-[var(--color-m3-surface)] border border-white/10 text-[var(--color-m3-on-surface)] text-sm rounded-lg focus:ring-2 focus:ring-[var(--color-m3-primary)] focus:border-[var(--color-m3-primary)] block w-full sm:w-auto p-2"
          >
            {availableRegions.map((region) => (
              <option key={region.code} value={region.code}>
                {region.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="space-y-2">
        {renderProviderGroup("Stream", currentRegionData.flatrate)}
        {renderProviderGroup("Rent", currentRegionData.rent)}
        {renderProviderGroup("Buy", currentRegionData.buy)}

        {!currentRegionData.flatrate && !currentRegionData.rent && !currentRegionData.buy && (
          <p className="text-sm text-[var(--color-m3-on-surface-variant)] italic">
            No providers available in this region.
          </p>
        )}
      </div>

      {currentRegionData.link && (
        <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-end">
          <a
            href={currentRegionData.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-m3-on-surface-variant)] hover:text-[var(--color-m3-primary)] transition-colors"
          >
            <span>Availability via JustWatch / TMDB</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
}
