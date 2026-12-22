import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const checkDb = searchParams.get("deep") === "1";

  let dbStatus: "ok" | "error" | "skipped" = "skipped";
  if (checkDb) {
    try {
      const db = await getDb();
      await db.command({ ping: 1 });
      dbStatus = "ok";
    } catch (error) {
      console.error("Health check DB ping failed:", error);
      dbStatus = "error";
    }
  }

  const healthy = dbStatus !== "error";
  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      database: dbStatus,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 }
  );
}
