import { NextResponse } from "next/server";

const ALLOWED_SIZES = new Set(["w45", "w92", "w154", "w185", "w342", "w500", "w780", "original"]);
const SAFE_PATH_RE = /^\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/i;

/**
 * Same-origin proxy for TMDB poster/cast/provider images.
 * Prevents broken images in regions/ISPs where image.tmdb.org is blocked or throttled
 * (e.g. Jio/Airtel in India) while strictly preventing open-proxy/SSRF abuse.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get("path") ?? "";
  const size = searchParams.get("size") ?? "w500";

  if (!ALLOWED_SIZES.has(size) || !SAFE_PATH_RE.test(path)) {
    return NextResponse.json({ error: "Invalid image request" }, { status: 400 });
  }

  const upstreamUrl = `https://image.tmdb.org/t/p/${size}${path}`;

  try {
    const res = await fetch(upstreamUrl, {
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 604800 },
    });

    if (!res.ok) {
      return new NextResponse(null, { status: res.status === 404 ? 404 : 502 });
    }

    const contentType = res.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return new NextResponse(null, { status: 502 });
    }

    const body = await res.arrayBuffer();
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    console.error("TMDB image proxy failed:", error);
    return new NextResponse(null, { status: 502 });
  }
}
