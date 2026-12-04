import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

function getUserId(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  return auth.slice(7).trim();
}

export async function GET(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const limit = parseInt(searchParams.get("limit") || "50");
  const type = searchParams.get("type");
  const from = searchParams.get("from");

  let query = supabase
    .from("diary_entries")
    .select("*")
    .eq("user_id", userId)
    .order("date", { ascending: false })
    .limit(limit);

  if (type === "episode" || type === "positive") {
    query = query.eq("type", type);
  }
  if (from) {
    query = query.gte("date", from);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "DB error" }, { status: 500 });

  return NextResponse.json({ entries: data || [] });
}

export async function POST(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();

  // Support batch insert for sync queue
  const items = Array.isArray(body.entries) ? body.entries : [body];

  const rows = items.map((d: any) => ({
    user_id: userId,
    type: d.type,
    date: d.date || new Date().toISOString(),
    duration: d.type === "episode" ? (d.duration || null) : null,
    amount: d.type === "episode" ? (d.amount || 0) : 0,
    platform: d.type === "episode" ? (d.platform || null) : null,
    mood_before: d.mood_before || null,
    mood_after: d.mood_after || null,
    triggers: d.triggers || [],
    notes: d.notes || null,
  }));

  const { data, error } = await supabase
    .from("diary_entries")
    .insert(rows)
    .select("id");

  if (error) {
    console.error("Mobile diary insert error:", error);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, ids: data?.map((r) => r.id) || [] });
}

export async function DELETE(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const { error } = await supabase
    .from("diary_entries")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) return NextResponse.json({ error: "DB error" }, { status: 500 });

  return NextResponse.json({ ok: true });
}
