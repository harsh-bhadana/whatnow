import crypto from "crypto";
import { NextResponse } from "next/server";
import { GoogleGenAI, Type, Schema } from "@google/genai";
import { z } from "zod";
import { env } from "@/env";
import { getDb } from "@/lib/mongodb";

const ai = env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY })
  : null;

const benchmarkSchema = z.array(
  z.object({
    id: z.number().int().positive(),
    type: z.enum(["movie", "tv"]),
  })
);

function isAuthorized(authHeader: string | null): boolean {
  const secret = env.CRON_SECRET;
  if (!secret || !authHeader) return false;

  const expected = Buffer.from(`Bearer ${secret}`, "utf8");
  const actual = Buffer.from(authHeader, "utf8");
  if (expected.length !== actual.length) return false;

  return crypto.timingSafeEqual(expected, actual);
}

async function verifyTmdbItem(item: { id: number; type: "movie" | "tv" }): Promise<boolean> {
  if (!env.TMDB_API_KEY) return false;
  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/${item.type}/${item.id}?api_key=${env.TMDB_API_KEY}&language=en-US`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  try {
    if (!env.CRON_SECRET) {
      console.error("CRON_SECRET is not configured; refusing to run benchmark rotation.");
      return NextResponse.json({ error: "Cron not configured" }, { status: 503 });
    }

    if (!isAuthorized(request.headers.get("authorization"))) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!ai) {
      return NextResponse.json({ error: "AI service unavailable" }, { status: 503 });
    }

    const prompt = `
You are a master film and TV curator.
Generate a diverse list of 15 globally recognized, highly polarizing, or foundational movies and 5 highly foundational TV shows that are excellent for gauging a user's taste preferences.
Include a mix of genres (Sci-Fi, Romance, Action, Drama, Anime) and eras.

For each item, provide:
1. 'id': The correct TMDB (The Movie Database) integer ID.
2. 'type': Either "movie" or "tv" (use "movie" for anime films like Spirited Away).

IMPORTANT: You MUST provide accurate TMDB IDs.
EXAMPLES of good benchmarks:
- Movies: Inception (27205), The Godfather (238), Spirited Away (129), Parasite (496243).
- TV Shows: Breaking Bad (1396), Game of Thrones (1399), The Office (2316).

Output a JSON array of objects.
`;

    const schema: Schema = {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.INTEGER },
          type: { type: Type.STRING },
        },
        required: ["id", "type"],
      },
    };

    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
      },
    });

    if (!response.text) {
      throw new Error("Empty response from Gemini");
    }

    const parsed = benchmarkSchema.safeParse(JSON.parse(response.text));
    if (!parsed.success) {
      console.error("Benchmark schema validation failed:", parsed.error.flatten());
      return NextResponse.json({ error: "Invalid benchmark response" }, { status: 502 });
    }

    // Deduplicate and verify each ID against TMDB before storing
    const uniqueItems = Array.from(
      new Map(parsed.data.map((item) => [`${item.type}:${item.id}`, item])).values()
    );

    const verificationResults = await Promise.all(
      uniqueItems.map(async (item) => ((await verifyTmdbItem(item)) ? item : null))
    );
    const verifiedItems = verificationResults.filter(
      (item): item is { id: number; type: "movie" | "tv" } => item !== null
    );

    if (verifiedItems.length < 5) {
      console.error(`Only ${verifiedItems.length} verified benchmarks returned; keeping existing set.`);
      return NextResponse.json({ error: "Insufficient verified benchmarks" }, { status: 502 });
    }

    const db = await getDb();
    const collection = db.collection("benchmark_sets");

    // Insert new set first (versioned) so readers never observe an empty collection
    await collection.insertOne({
      createdAt: new Date(),
      items: verifiedItems,
    });

    // Retain only the 3 most recent sets
    const oldSets = await collection
      .find({}, { sort: { createdAt: -1 }, skip: 3, projection: { _id: 1 } })
      .toArray();
    if (oldSets.length > 0) {
      await collection.deleteMany({ _id: { $in: oldSets.map((doc) => doc._id) } });
    }

    return NextResponse.json({ success: true, count: verifiedItems.length });
  } catch (error: unknown) {
    console.error("Cron rotate-benchmarks failed:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
