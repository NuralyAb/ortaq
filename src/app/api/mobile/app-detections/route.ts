import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = authHeader.slice(7).trim();
  const { detections } = await req.json();

  if (!Array.isArray(detections) || detections.length === 0) {
    return NextResponse.json({ error: "No detections" }, { status: 400 });
  }

  const rows = detections.map(
    (d: {
      packageName: string;
      appName: string;
      detectedAt: string;
      durationMs: number;
    }) => ({
      user_id: userId,
      package_name: d.packageName,
      app_name: d.appName,
      detected_at: d.detectedAt,
      duration_ms: d.durationMs,
    })
  );

  const { error } = await supabase.from("app_detections").insert(rows);

  if (error) {
    console.error("App detections insert error:", error);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, count: rows.length });
}

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = authHeader.slice(7).trim();
  const url = new URL(req.url);
  const limit = parseInt(url.searchParams.get("limit") || "50");

  const { data, error } = await supabase
    .from("app_detections")
    .select("*")
    .eq("user_id", userId)
    .order("detected_at", { ascending: false })
    .limit(limit);

  if (error) {
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }

  return NextResponse.json(data || []);
}
