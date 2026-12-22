Beyond TMDB and JustWatch, a rich ecosystem of dedicated APIs covers specialized niches—from tracking user watch histories and aggregating ratings to retrieving raw media files, subtitling, and streaming availability.

---

### 1. Alternative Streaming & Availability

If JustWatch’s non-commercial licensing is too restrictive, these provide strong streaming location alternatives:

* **WatchMode API**
* **What it does:** Aggregates streaming links, deep-links (to launch directly in native apps), and availability across 200+ services globally. It also maps cross-platform IDs (IMDb, TMDB, TVDB, Trakt).
* **Free Tier:** 1,000 requests/month (suitable for small side projects).



---

### 2. General Metadata & Rating Aggregation

For pulling ratings (Rotten Tomatoes, Metacritic, IMDb) or simple metadata via unique IMDb IDs:

* **OMDb API (Open Movie Database)**
* **What it does:** A lightweight, community-maintained RESTful web service to query IMDb data directly. Great for grabbing poster images, plots, and combined scores (Rotten Tomatoes %, Metascore, IMDb ratings).
* **Free Tier:** 1,000 requests/day with a free API key.


* **MDBList API**
* **What it does:** Aggregates scores across almost every major platform (IMDb, TMDB, Trakt, Letterboxd, Metacritic, Rotten Tomatoes) into a single payload, while allowing you to build custom dynamic movie lists based on complex filters.
* **Free Tier:** 1,000 calls/day for registered users.



---

### 3. User Tracking, Recommendations, & Social

If you are building an app that requires "watchlist" functionality, scrobbling, or trending metrics:

* **Trakt.tv API**
* **What it does:** Powers social tracking. It lets you fetch user watch histories, custom lists, popularity trends, comment feeds, and personalized recommendations, as well as sync a user's watched status across devices.
* **Free Tier:** Free for non-commercial/personal use (up to 1,000 calls per 5 minutes).


* **TasteDive API**
* **What it does:** Recommendation engine. Input a movie or TV show title, and it outputs a curated list of similar media titles with descriptions and YouTube trailer links.
* **Free Tier:** Generous free key allocation for personal projects.



---

### 4. High-Resolution Fanart & Graphics

TMDB offers basic posters/backdrops, but dedicated graphic APIs provide higher-quality assets (logos, clearart, banners, character art):

* **Fanart.tv API**
* **What it does:** Provides high-resolution graphic assets that media centers (like Kodi or Plex) use—including transparent PNG movie logos (`hdmovielogo`), movie discs (`moviedisc`), character art, and backgrounds.
* **Free Tier:** 100% free; requires generating a developer key on their portal.



---

### 5. Specialized: Subtitles & Video Data

For media playback tools, metadata scrubbers, or local video library tools:

* **OpenSubtitles REST API**
* **What it does:** Search, query, and download movie/TV subtitles programmatically in dozens of languages using hash matching or movie titles.
* **Free Tier:** Free account allows searching and downloading up to ~20–50 subtitles per day.


* **TheTVDB API** *(Note on status)*
* **What it does:** Historically the gold standard for TV metadata and ordering (e.g., DVD order vs. Airing order).
* **Free Tier Status:** Unlike the others, TVDB **eliminated its true free tier** for new developers. It now uses a subscriber model ($11.99/yr) or requires user-contributed translations to unlock key access.



---

### Quick Comparison Matrix

| API | Core Value | Free Tier Limits |
| --- | --- | --- |
| **OMDb** | IMDb, Metacritic & Rotten Tomatoes ratings | 1,000 requests/day |
| **WatchMode** | Deep-links & streaming providers | 1,000 requests/month |
| **Trakt.tv** | Syncing watch history, social features & lists | Rate-limited (1000/5 mins), non-commercial |
| **MDBList** | Multi-source rating aggregator | 1,000 requests/day |
| **Fanart.tv** | Transparent logos, disc art, high-res backdrops | Free with API key |
| **TasteDive** | "If you liked X, try Y" recommendations | Free key (Rate-limited) |
